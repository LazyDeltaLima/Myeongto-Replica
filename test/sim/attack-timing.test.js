// test/sim/attack-timing.test.js — the official normal-attack timing for operators (and the shared rules with enemies:
// test/sim/feedback5-enemy-swing.test.js): the client's `AbstractAnimatedAbility.UpdatePlaybackSpeed` (the clip scale =
// interval ÷ clip within [0.1, `_maxAnimScale`], the swing = scale × clip, the strike at the OnAttack frame × scale),
// `AbilityStandard.CastToTarget` (the cooldown restarts as the swing starts), `Ability.InterruptIfNot` (a stun cuts the
// swing and leaves the cooldown), `Entity.OnTick` (the cooldown runs through a stun), `DoCastOnTargets` (a target dead at the
// strike is skipped: a whiff) — server/sim/ai.js updateAlly / attackTiming; docs/rules/sim.md 「일반 공격 타이밍」. The data:
// data/chess.json `attackAnim` (tools/build-data.mjs opAttackAnim ← tools/assets/local-attack-timing.json + data/assets.json).
// Run: node --test test/sim/attack-timing.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBattle, enemyRec, chessRec, checkInvariants } from '../helpers/battleHarness.js';
import { getDefaultSource, normAttackAnim } from '../../server/sim/simdata.js';
import { skillModeIndex } from '../../shared/skill-modes.js';
import { attackTiming, laterSpell } from '../../server/sim/ai.js';
import { TICK } from '../../server/sim/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
const opRec = (a) => ({ base: normAttackAnim(a.base), skills: a.skills.map((r) => normAttackAnim(r)) });
const ds = getDefaultSource();
const near = (a, b, msg, ticks = 2) => assert.ok(Math.abs(a - b) <= ticks * TICK + 1e-9, `${msg}: ${a.toFixed(3)} vs ${b.toFixed(3)}`);
const done = (h) => { checkInvariants(h.b); assert.equal(h.b.errors.length, 0, JSON.stringify(h.b.errors[0])); };

const HIT = 0.4, BAT = 2;
/** One test operator (clip 1 s, strike at HIT, interval BAT) facing a dummy on the next tile. */
function field({ max = 1, enemies = 1, begin = null, noT = 0 } = {}) {
  const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: BAT }, skill: null, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
    attackAnim: { base: { clip: 'Attack', dur: 1, hit: HIT, max, ...(begin ? { begin, esc: 0.5 } : {}), ...(noT ? { noT } : {}) }, skills: [] } };
  const h = makeBattle({
    defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0 }) } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: Array.from({ length: enemies }, (_, i) => ({ key: 'e', pos: [10, 5 + i] })),
    content: 'none', autoFinish: false, timeLimit: 60, hooks: ['attack', 'damaged'], captureNoisy: true,
  });
  return { h, u: h.unit('t_op') };
}
const strikes = (h, u) => h.hooksOf('attack').filter((c) => c.attacker === u).map((c) => c.t);

test('data: every operator carries its attack modes\' clips with the client\'s timing (chess.json / backups.json attackAnim)', () => {
  const timing = readJson('tools/assets/local-attack-timing.json').ops;
  const chess = readJson('data/chess.json');
  let n = 0;
  for (const r of Object.values(chess)) {
    if (r.isDiy || !r.charId || !timing[r.charId]) continue;
    const a = r.attackAnim?.base;
    if (!a) continue;
    n++;
    const ab = timing[r.charId].attack[0];
    assert.equal(a.max, ab.max, `${r.chessId} _maxAnimScale`);
    assert.equal(a.pre ?? 0, ab.pre ?? 0, `${r.chessId} _preDelay`);
    assert.equal(a.sel ?? 0, ab.sel ?? 0, `${r.chessId} _selectTargetTiming`);
  }
  assert.ok(n > 200, `${n} chess records with a Default attack clip`);
  // spot checks: 送葬人 (no bound, targets taken at the strike), 格雷伊 (bound 1), 地灵 (no OnAttack wait: _preDelay 0.5)
  assert.deepEqual(chess.chess_char_2_01_a.attackAnim.base, { clip: 'Attack', dur: 1.633333, hit: 0.533333, max: -1, sel: 1 });
  assert.deepEqual(chess.chess_char_1_14_a.attackAnim.base, { clip: 'Attack', dur: 1, hit: 0.466667, max: 1, noT: 1, toPos: 1 });   // (`_allowNoTarget`, `_emitToInputPosWhenTargetIsInvalid`)
  assert.deepEqual(chess.chess_char_1_11_a.attackAnim.base, { clip: 'Attack', dur: 1.9, hit: 0.6, max: 1, pre: 0.5, wait: 0 });
  // a skill mode's own clip (跃跃 S2 乐趣加倍: Skill_Loop) and a skill keeping the Default mode (null)
  assert.equal(chess.chess_char_1_09_a.attackAnim.skills.length, 2);
  assert.equal(chess.chess_char_1_09_a.attackAnim.skills[1].clip, 'Skill_Loop');
  // the 补位 / 自选 units carry it too
  const backups = readJson('data/backups.json');
  for (const [id, u] of Object.entries(backups.units)) if (timing[id]?.attack?.[0]) assert.ok(u.attackAnim?.base, `${id} backups unit`);
});

test('attackTiming of real operators: 格雷伊 (bound 1) swings at the clip\'s own speed and idles; 送葬人 (no bound) stretches the clip over the interval', () => {
  const t = (id) => {
    const def = ds.getChess(id);
    return attackTiming({ def, side: 'ally', skill: null, s: { interval: def.stats.bat * 100 / def.stats.aspd } });
  };
  const g = t('chess_char_1_14_a');
  assert.ok(Math.abs(g.strike - 0.466667) < 1e-9 && Math.abs(g.action - 1) < 1e-9, `格雷伊 ${JSON.stringify(g)}`);
  const s = t('chess_char_2_01_a');
  const k = 2.3 / 1.633333;
  assert.ok(Math.abs(s.strike - 0.533333 * k) < 1e-9 && Math.abs(s.action - 2.3) < 1e-9 && s.sel === 1, `送葬人 ${JSON.stringify(s)}`);
  const d = t('chess_char_1_11_a');
  assert.ok(Math.abs(d.strike - 0.5) < 1e-9, `地灵: _preDelay × scale (${d.strike})`);
});

test('an operator swings as its cooldown ends and strikes at the damage frame: a swing event, the strike HIT later, one swing per interval', () => {
  const { h, u } = field();
  h.run(4.5);
  const sw = h.eventsOf('swing').filter((e) => e[1] === u.id);
  assert.ok(sw.length >= 3, `${sw.length} swings`);
  assert.deepEqual(sw[0].slice(2, 4), [HIT, 'none'], 'windup and the strike\'s projKind');
  // its 6th field: the main target it turns to (docs/rules/render.md 「공격 방향」), the 5th the Default-clip flag 0
  assert.equal(sw[0][4], 0, 'no Default clip under a skill');
  assert.ok(h.b.units.some((e) => e.id === sw[0][5] && e.side === 'enemy'), 'it turns to its target');
  const s = strikes(h, u);
  near(s[0], TICK + HIT, 'the first strike: its wind-up after the first tick');
  near(s[1] - s[0], BAT, 'then one per interval', 1);
  near(s[2] - s[1], BAT, 'then one per interval', 1);
  done(h);
});

test('a stun cuts an operator\'s swing; the cooldown restarted at the swing start and ran through the stun', () => {
  const { h, u } = field();
  h.step();
  assert.ok(u.swing, 'swinging from the first tick');
  const t0 = h.b.time - TICK;
  h.run(0.2);
  h.b.applyStatus(u, 'stun', { duration: 0.5 });
  h.run(BAT + HIT + 0.2);
  const s = strikes(h, u);
  assert.ok(s[0] > t0 + 0.7, 'the cut swing never struck');
  near(s[0], t0 + BAT + HIT, 'the next swing a whole interval after the cut one started (not after the stun)');
  done(h);
});

// docs/rules/sim.md 「일반 공격 타이밍」 「대상이 휘두름 중 죽으면」: the ability ends TARGET_DEAD at its strike, its cooldown
// refunded — the next swing starts in the next check; an ability with `_allowNoTarget` (`noT`) whiffs and keeps its cooldown,
// an attack all the same (`OnOutputAttackOrHeal`)
test('the target dies during the swing: no attack at that strike and the cooldown back — the next swing starts at once; `_allowNoTarget` whiffs, the next swing an interval after it started', () => {
  {
    const { h, u } = field({ enemies: 2 });
    h.step();
    const t0 = h.b.time - TICK, target = u.swing.targets[0];
    h.b.dealDamage(null, target, { amount: 1e10, type: 'true' });
    h.run(HIT);
    assert.equal(strikes(h, u).length, 0, 'no attack made on the other enemy at that strike (targets are taken as the swing starts)');
    h.run(BAT - 0.2);
    near(strikes(h, u)[0], t0 + HIT + HIT + 2 * TICK, 'the cooldown came back at the strike: a new swing on the other enemy right after', 2);
    done(h);
  }
  {
    const { h, u } = field({ enemies: 2, noT: 1 });
    h.step();
    assert.equal(u.swing.noT, true, 'the swing carries the ability\'s flag');
    const t0 = h.b.time - TICK, target = u.swing.targets[0];
    h.b.dealDamage(null, target, { amount: 1e10, type: 'true' });
    h.run(HIT + 0.2);
    assert.deepEqual(h.hooksOf('attack').filter((c) => c.attacker === u).map((c) => c.targets.length), [0], 'a whiff: an attack that hits nobody');
    assert.equal(h.hooksOf('damaged').filter((c) => c.source === u).length, 0, 'no damage');
    h.run(BAT);
    near(strikes(h, u)[1], t0 + BAT + HIT, 'no cooldown back');
    done(h);
  }
});

test('a whiff counts as an attack: 1 SP of an attack-type skill (`SpController.OnOutputAttackOrHeal` asks no target), also when the ability takes its targets at the strike; a cast "next attack" that whiffs is spent, no charge and no cooldown back', () => {
  const mk = () => {   // 迷迭香 S1: attack SP; her attack and S1's ability take their targets at the strike (`sel` 1) and allow none (`noT`)
    const h = makeBattle({ units: [{ chessId: 'chess_char_6_12_a', row: 10, col: 4, skillIndex: 0 }], enemies: [], autoFinish: false, timeLimit: 60, hooks: ['attack'] });
    const u = h.unit('chess_char_6_12_a');
    h.run(2);
    return { h, u, e: h.spawn('dummy', { pos: [10, 6] }) };
  };
  const swing = (h, u) => { for (let i = 0; i < 300 && !u.swing; i++) h.step(); assert.ok(u.swing, 'she swings'); };
  const strike = (h, u) => { for (let i = 0; i < 300 && u.swing; i++) h.step(); assert.ok(!u.swing, 'the strike'); };
  {
    const { h, u, e } = mk();
    assert.deepEqual([u.skill.id, u.skill.spType], ['skchr_rosmon_1', 'attack']);
    swing(h, u);
    assert.deepEqual([u.swing.sel, u.swing.noT], [1, true]);
    const sp = u.skill.sp;
    e.alive = false;
    strike(h, u);
    assert.equal(u.skill.sp, sp + 1, 'the whiff gives its SP — docs/rules/sim.md 「일반 공격 타이밍」 「대상이 휘두름 중 죽으면」');
    assert.ok(u.atkCd > 0 && u.castLeft > 0, 'the swing plays out, no cooldown back');
    assert.equal(u.stats.attacks, 1);
    done(h);
  }
  {
    const { h, u, e } = mk();
    u.skill.gainSp(u.skill.spCost, 'init');
    for (let i = 0; i < 300 && !(u.swing && u.skill.pending); i++) h.step();
    assert.ok(u.swing?.noT && u.swing.isSkill, 'the swing of her cast');
    e.alive = false;
    strike(h, u);
    assert.deepEqual([u.skill.active, u.skill.pending, u.skill.charges, u.skill.sp], [false, false, 0, 0], 'the cast is spent (its ability did not end TARGET_DEAD) and gives no SP');
    assert.ok(u.atkCd > 0, 'no cooldown back');
    done(h);
  }
});

test('_maxAnimScale: a bound of 1 leaves a slow attacker\'s swing at the clip length, no bound stretches it over the interval', () => {
  for (const [max, strike, action] of [[1, HIT, 1], [-1, HIT * BAT, BAT], [1.1, HIT * 1.1, 1.1]]) {
    const { h, u } = field({ max });
    const t = attackTiming(u);
    assert.ok(Math.abs(t.strike - strike) < 1e-9 && Math.abs(t.action - action) < 1e-9, `max ${max}: ${JSON.stringify(t)}`);
    h.run(BAT + 1);
    near(strikes(h, u)[0], TICK + strike, `max ${max}: the strike`);
    done(h);
  }
});

// docs/rules/render.md 「공격 방향」: the swing names the target its unit turns to (the client's `DealWithFaceDirection`);
// with no target left and blocking nobody, ['face', unit] turns it back (`IdleState.OnEnter` → `TryFaceToIdleDirection`)
test('the swing names its main target — an enemy it blocks behind it too; no target left → a face event back to its deploy direction', () => {
  const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: BAT }, skill: null, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
    attackAnim: { base: { clip: 'Attack', dur: 1, hit: HIT, max: 1 }, skills: [] } };
  const h = makeBattle({
    defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 250, def: 0, speed: 0 }) } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, 3.6] }],   // behind it (it faces RIGHT)
    content: 'none', autoFinish: false, timeLimit: 60, captureNoisy: true,
  });
  const u = h.unit('t_op');
  h.run(BAT * 3 + 1);
  const foe = h.b.units.find((e) => e.side === 'enemy');
  const sw = h.eventsOf('swing').filter((e) => e[1] === u.id);
  assert.ok(sw.length >= 1 && sw[0][5] === foe.id, `it turns to the enemy it blocks behind it: ${JSON.stringify(sw[0])}`);
  assert.ok(!foe.alive, 'the enemy died');
  const face = h.eventsOf('face').filter((e) => e[1] === u.id);
  assert.equal(face.length, 1, 'then one turn back');
  assert.equal(u.faced, false);
  done(h);
});

test('an ability that faces its deploy direction (_faceToDefault) swings with \'D\', one that turns nowhere with no face (6th field absent or null)', () => {
  for (const [face, want] of [[2, 'D'], [0, undefined]]) {
    const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: BAT }, skill: null, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
      attackAnim: { base: { clip: 'Attack', dur: 1, hit: HIT, max: 1, face }, skills: [] } };
    const h = makeBattle({
      defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0 }) } },
      units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, 5] }],
      content: 'none', autoFinish: false, timeLimit: 60, captureNoisy: true,
    });
    const u = h.unit('t_op');
    h.run(0.5);
    const sw = h.eventsOf('swing').filter((e) => e[1] === u.id);
    assert.equal(sw[0][5] ?? undefined, want, `face ${face}`);   // (a first attack fills the fields before its 8th: null)
    done(h);
  }
});

// docs/rules/render.md 「Spine 클립 커버리지」 A: a swing whose main target is an enemy its unit blocks carries a 7th field 1
// (the client's COMBAT state attacks with the mode's `_combat` ability — Character._FetchCombatTarget, the first blocked
// enemy); the renderer plays the role's combat clip for it
test('the swing marks a blocked main target (7th field 1); an enemy out of block range leaves no 7th field', () => {
  const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: BAT }, skill: null, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
    attackAnim: { base: { clip: 'Attack', dur: 1, hit: HIT, max: 1 }, skills: [] } };
  for (const [col, want] of [[4.4, 1], [5, undefined]]) {
    const h = makeBattle({
      defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0 }) } },
      units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, col] }],
      content: 'none', autoFinish: false, timeLimit: 60, captureNoisy: true,
    });
    const u = h.unit('t_op');
    // its first swing comes before its first block search (Character.OnTick: the attack, then _SearchBlockee): the
    // second swing carries the block
    h.run(BAT + 0.5);
    const sw = h.eventsOf('swing').filter((e) => e[1] === u.id);
    assert.ok(sw.length >= 2, `col ${col}: two swings`);
    assert.equal(sw[1][6], want, `col ${col}: ${JSON.stringify(sw[1])}`);
    if (want) assert.ok(u.blocking.length === 1, 'it blocks the enemy');
    done(h);
  }
});

test('a ThreePart attack\'s first-attack begin: scaled with the clip, the strike after it (ThreePartOneshotAnimation.InitAnimation)', () => {
  const u = (max) => ({ s: { interval: 2 }, def: { attackAnim: { clip: 'Attack', dur: 1, hit: 0.4, max, begin: 0.2 } } });
  // no bound: scale = 2 ÷ (0.2 + 1), the strike at (0.2 + 0.4) × scale; the following swings 2 ÷ 1
  let t = attackTiming(u(-1), undefined, true);
  near(t.strike, 0.6 * 2 / 1.2 - TICK, 'first, no bound', 0);
  near(t.action, 2, 'the swing fills the interval', 0);
  assert.equal(t.begun, true);
  t = attackTiming(u(-1), undefined, false);
  near(t.strike, 0.8, 'not first', 0);
  assert.equal(t.begun, false);
  // a bound of 1 (실버애쉬 더 레인프로스트, 르무엔 S2): the begin at its own length before the strike
  near(attackTiming(u(1), undefined, true).strike, 0.6 - TICK, 'first, bound 1', 0);
  near(attackTiming(u(1), undefined, false).strike, 0.4, 'not first, bound 1', 0);
  // no begin in the record: `first` changes nothing
  near(attackTiming({ s: { interval: 2 }, def: { attackAnim: { clip: 'Attack', dur: 1, hit: 0.4, max: 1 } } }, undefined, true).strike, 0.4, 'no begin', 0);
  // the data: 德克萨스 Default (key Attack_Begin = the clip Attack_Start, 0.5 s; _escapeTime 0.5)
  const tex = readJson('data/chess.json').chess_char_1_08_a.attackAnim.base;
  assert.equal(tex.begin, 0.5);
  assert.equal(tex.esc, 0.5);
});

test('the first swing of a spell opens on the begin (8th field 1) and strikes later; the next ones do not; a target lost past _escapeTime starts a new spell', () => {
  const { h, u } = field({ begin: 0.2 });
  h.run(4.5);
  const sw = h.eventsOf('swing').filter((e) => e[1] === u.id);
  assert.ok(sw.length >= 3, `${sw.length} swings`);
  assert.equal(sw[0][7], 1, `the first: ${JSON.stringify(sw[0])}`);
  near(sw[0][2], Math.round((HIT + 0.2 - TICK) * 1000) / 1000, 'its wind-up: the begin, then the strike frame (bound 1)', 0);
  assert.equal(sw[1][7], undefined, `the second: ${JSON.stringify(sw[1])}`);
  near(sw[1][2], HIT, 'the second: the strike frame alone', 0);
  const s = strikes(h, u);
  near(s[0], TICK + HIT + 0.2, 'the first strike waits for the begin');
  near(s[1] - s[0], BAT - 0.2, 'the second one interval after the first swing started', 1);
  // the target leaves (killed); a new one arrives after the swing has ended + _escapeTime 0.5: a first attack again
  for (const e of h.b.units.filter((x) => x.side === 'enemy')) h.b.dealDamage(null, e, { amount: 1e12, type: 'true' });
  h.run(3);
  h.spawn('e', { pos: [10, 5] });
  h.run(1);
  const late = h.eventsOf('swing').filter((e) => e[1] === u.id).at(-1);
  assert.equal(late[7], 1, `a new spell: ${JSON.stringify(late)}`);
  done(h);
});

test('a target lost within _escapeTime keeps the spell: the next swing has no begin', () => {
  const { h, u } = field({ begin: 0.2 });
  h.run(0.1);   // the first swing (0.6 s wind-up, swing over at BAT)
  for (const e of h.b.units.filter((x) => x.side === 'enemy')) h.b.dealDamage(null, e, { amount: 1e12, type: 'true' });
  h.run(BAT - 0.1 + 0.2);   // ready at BAT; no target until BAT + 0.2 < BAT + 0.5
  h.spawn('e', { pos: [10, 5] });
  h.run(0.5);
  const sw = h.eventsOf('swing').filter((e) => e[1] === u.id);
  assert.equal(sw.length, 2);
  assert.equal(sw[1][7], undefined, `no begin: ${JSON.stringify(sw[1])}`);
  done(h);
});

test('a new attack interval re-times the running cooldown keeping its progress (OnAttackTimeChanged → ResetButKeepProgress)', () => {
  const { h, u } = field();
  h.step();
  const t0 = h.b.time - TICK;
  h.run(0.5 - TICK);   // 0.5 s into a 2 s cooldown: 1.5 s (75 %) left
  h.b.addBuff(u, { key: 'test:aspd', duration: Infinity, mods: { aspd: 100 } });   // interval 2 → 1
  approx(u.s.interval, 1, 'ASPD 200');
  h.run(1.5);
  const s = strikes(h, u);
  // 75 % of the new 1 s is left: the next swing 0.75 s later (not the 1.5 s left of the old interval)
  near(s[1], t0 + 0.5 + 0.75 + HIT, 'the second strike', 1);
  done(h);
});

/** A test operator whose skill (index 1, 3 s) switches it to an attack mode of its own: S clip 0.5 s, strike at 0.1. */
function modeField({ det = false, baseDet = false, begin = 0, stay = 0 } = {}) {
  const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: BAT }, skill: { duration: 3 }, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
    attackAnim: { base: { clip: 'Attack', dur: 1, hit: HIT, max: 1, ...(baseDet ? { det: 1 } : {}), ...(begin ? { begin, esc: 0.5 } : {}) },
      skills: [null, { clip: 'Skill_1', dur: 0.5, hit: 0.1, max: 1, ...(det ? { det: 1 } : {}), ...(begin ? { begin, esc: 0.5 } : {}), ...(stay ? { stay } : {}) }] } };
  const h = makeBattle({
    defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0 }) } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, 5] }],
    content: 'generic', kits: { t_op: () => ({ skill: { kind: 'duration', duration: 3, trigger: 'NEVER' } }) },
    autoFinish: false, timeLimit: 60, hooks: ['attack'], captureNoisy: true,
  });
  return { h, u: h.unit('t_op') };
}
const approx = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

test('a skill that switches the attack mode: its mode\'s attack is ready at once (its own cooldown); at the skill\'s end the Default attack is too', () => {
  const { h, u } = modeField();
  h.run(1.2);   // the first Default swing struck at HIT; its cooldown runs to 2 s
  assert.equal(strikes(h, u).length, 1);
  assert.ok(u.atkCd > 0.5, `the Default cooldown is running: ${u.atkCd}`);
  assert.ok(u.skill.activate('manual', { free: true }));
  const cast = h.b.time;
  h.run(0.3);
  const s = strikes(h, u);
  assert.equal(s.length, 2, 'the skill mode swings without waiting for the Default cooldown');
  near(s[1], cast + 0.1, 'its strike frame after the switch', 2);
  // the skill ends 3 s after the cast, inside a skill-mode cooldown: the Default attack swings at once
  h.runUntil(() => !u.skill.active, 4);
  const end = h.b.time, n = strikes(h, u).length;
  h.run(HIT + 3 * TICK);
  assert.equal(strikes(h, u).length, n + 1, 'the Default attack right after the skill');
  near(strikes(h, u).at(-1), end + HIT, 'its strike frame after the switch', 2);
  done(h);
});

// The cause this guards: the old ability was once let play on when its prefab does not interrupt on detach. `Ability.DoDetach`
// clears it all the same (`CleanupForNextCast`); only the ON_AFTER_ATTACK of its finish callback tells the two apart.
test('a mode switch during a swing cuts it, whether or not its ability interrupts on detach (docs/rules/sim.md 「일반 공격 타이밍」 「모드가 바뀌면」); only an interrupted one is an attack that ended', () => {
  for (const baseDet of [false, true]) {
    const { h, u } = modeField({ baseDet });
    h.step();   // a Default swing from the first tick: its strike at HIT, the swing 1 s long
    const t0 = h.b.time - TICK;
    h.run(0.2);
    assert.ok(u.swing, 'mid wind-up');
    assert.ok(u.skill.activate('manual', { free: true }));
    h.step();
    assert.equal(Number.isFinite(u.attackEndAt), baseDet, `ON_AFTER_ATTACK at the switch: ${u.attackEndAt}`);
    h.run(HIT + 0.3 - TICK);
    const s = strikes(h, u);
    assert.equal(s.length, 1, 'the cut Default swing never struck; the skill mode swung');
    assert.ok(s[0] < t0 + HIT - 1e-9, 'the strike is the skill mode\'s (0.1 s in), before the Default one\'s frame');
    done(h);
  }
});

// The cause this guards: the attack ability of a mode is the one its UnitMode points at, not one found by name (attack_timing.py
// modes_entry); 小满 S2's plays no clip and is not timed by its skill's stance clip (build-data.mjs opAttackAnim `noClip`).
test('a skill mode whose attack is a group (琳琅诗怀雅 S1 / S2) or has a name of its own (小满 S2 `Body/S2`) has its record: 小满\'s switch cuts the swing in progress', () => {
  const chess = readJson('data/chess.json');
  for (const i of [0, 1]) assert.equal(chess.chess_char_3_04_a.attackAnim.skills[i]?.clip, 'Attack', `琳琅诗怀雅 S${i + 1}: Body/Trigger's Attack`);
  const r = opRec(chess.chess_char_2_04_a.attackAnim);
  assert.equal(r.skills[1].noClip, true);
  for (const interval of [0.15, 0.7, 1.6]) {
    const t = attackTiming({ side: 'ally', def: { attackAnim: r, skill: { index: 1 } }, skill: { active: true }, s: { interval } });
    assert.ok(Math.abs(t.strike - Math.min(0.2, interval)) < 1e-9 && Math.abs(t.action - interval) < 1e-9, `小满 S2, ${interval} s: \`_preDelay\` 0.2 s, never scaled (${t.strike}, ${t.action})`);
  }
});

// The cause these guard: an operator's attack ability that plays no clip (`_animKey` empty) was timed as if the clip on the track
// were its own, scaled to the interval (build-data.mjs opAttackAnim `noClip`, ai.js attackTiming; docs/rules/sim.md 「일반 공격 타이밍」).
test('an operator\'s attack ability that plays no clip strikes `_preDelay` s in, at its stance\'s next OnAttack event, or at the end of the interval when the clip on the track has none (docs/rules/sim.md 「일반 공격 타이밍」)', () => {
  const timing = readJson('tools/assets/local-attack-timing.json').ops, modesOf = readJson('tools/assets/local-char-modes.json');
  const seen = [];
  for (const f of ['data/chess.json', 'data/seasons/act3autochess/chess.json']) {
    for (const c of Object.values(readJson(f))) {
      const row = timing[c.charId];
      if (!row || !c.attackAnim) continue;
      const recs = [[c.attackAnim.base, 0, null], ...c.attackAnim.skills.map((s, i) => [s, skillModeIndex(row.modes, i, modesOf[c.charId]?.skillMode ?? null), i])];
      for (const [s, m, i] of recs) {
        const ab = s && (i == null || m > 0) ? row.attack[m] : null;
        if (!ab || ab.anim !== '' || ab.chan) continue;
        const who = `${c.charId} ${i == null ? 'Default' : `S${i + 1}`}`;
        assert.equal(s.noClip, 1, `${who}: plays no clip`);
        if (i == null) assert.equal(s.clip, 'Idle', `${who}: the Default mode's Idle stays on the track`);
        const r = opRec(c.attackAnim), rec = i == null ? r.base : r.skills[i];
        for (const since of [0, 0.3, 2.9]) {
          const t = attackTiming({ side: 'ally', def: { attackAnim: r, skill: { index: i ?? 0 } }, skill: { active: i != null }, s: { interval: 1.5 } }, undefined, false, false, null, false, null, since);
          assert.ok(Math.abs(t.action - 1.5) < 1e-9, `${who}: the swing lasts the interval (${t.action})`);
          if (ab.wait === 0) assert.ok(Math.abs(t.strike - Math.min(1.5, ab.pre)) < 1e-9, `${who}: ${t.strike} for _preDelay ${ab.pre}`);
          else if (s.hit == null) assert.ok(Math.abs(t.strike - 1.5) < 1e-9, `${who}: ${t.strike}, no event to wait for`);
          else {
            // the stance's events: `hit` + k × `dur` after it starts looping `loopAt` s into the mode
            const at = since + t.strike - (rec.loopAt ?? 0) - rec.hit;
            assert.ok(t.strike <= rec.dur + 1e-9 + Math.max(0, (rec.loopAt ?? 0) - since) && Math.abs(at / rec.dur - Math.round(at / rec.dur)) < 1e-6, `${who}, ${since} s into the mode: ${t.strike} is not the stance's next OnAttack`);
          }
        }
        seen.push(who);
      }
    }
  }
  for (const k of ['char_2015_dusk S2', 'char_469_indigo S1', 'char_180_amgoat S3', 'char_291_aglina S2', 'char_1046_sbell2 Default']) assert.ok(seen.includes(k), `${k} was looked at`);
});

test('安洁莉娜 S2: the attack strikes at the next OnAttack of the looping stance clip (`Skill1_Loop` 0.466667 s, event 0.233333), after its 0.5 s begin clip', () => {
  const chess = readJson('data/chess.json');
  const c = Object.values(chess).find((v) => v.charId === 'char_291_aglina');
  const r = opRec(c.attackAnim);
  const at = (since) => attackTiming({ side: 'ally', def: { attackAnim: r, skill: { index: 1 } }, skill: { active: true }, s: { interval: 0.8 } }, undefined, false, false, null, false, null, since).strike;
  assert.ok(Math.abs(at(0) - 0.733333) < 1e-9, `the mode's first swing: begin 0.5 + 0.233333 (${at(0)})`);
  assert.ok(Math.abs(at(0.8) - (0.5 + 0.233333 + 0.466667 - 0.8)) < 1e-9, `0.8 s in: the loop's second event (${at(0.8)})`);
  assert.ok(Math.abs(at(1.6) - (0.5 + 0.233333 + 2 * 0.466667 - 1.6)) < 1e-9, `1.6 s in (${at(1.6)})`);
});

// The cause this guards: a Default-mode attack that plays no clip leaves its Idle on the track (attack_timing.py `mixFrom` sources),
// so a skill mode's first swing in the attack state opens on the skin's mix from Idle (docs/rules/sim.md 「일반 공격 타이밍」 스킨 믹스 클립).
test('圣聆初雪 (char_1046_sbell2) S2: switched to in the attack state, the first swing opens on the skin\'s mix clip from the Default mode\'s Idle', () => {
  const chess = readJson('data/chess.json');
  const c = Object.values(chess).find((v) => v.charId === 'char_1046_sbell2');
  const r = opRec(c.attackAnim);
  assert.equal(r.base?.clip, 'Idle');
  const u = { side: 'ally', def: { attackAnim: r, skill: { index: 1 } }, skill: { active: true }, s: { interval: 2 } };
  const plain = attackTiming(u, undefined, true).strike, mixed = attackTiming(u, undefined, true, false, null, false, r.base?.clip ?? null);
  assert.ok(mixed.from === 'Idle' && mixed.strike > plain + 0.5, `the mix Skill_2_Begin first (${plain} → ${mixed.strike})`);
});

// The cause this guards: whether the new mode's first swing opens on its begin clip is the switch's (`_restartFSM`), not the
// attack state's alone — `Unit.OnSwitchMode` restarts the state machine, `AttackState.OnEnter` casts a first attack.
test('a mode switch that restarts the state machine makes the next swing a first attack; one that does not keeps the spell (docs/rules/sim.md 「일반 공격 타이밍」 「모드가 바뀌면」)', () => {
  for (const stay of [0, 1, 2, 3]) {
    const { h, u } = modeField({ begin: 0.2, stay });
    h.run(1.2);
    assert.equal(swingsOf(h, u).length, 1);
    const n = () => swingsOf(h, u).length;
    assert.ok(u.skill.activate('manual', { free: true }));
    h.run(3 * TICK);
    assert.equal(n(), 2, 'the skill mode swings at once');
    assert.equal(swingsOf(h, u)[1][7], stay & 1 ? undefined : 1, `stay ${stay}: the skill mode's first swing`);
    h.runUntil(() => !u.skill.active, 4);
    const k = n();
    h.run(3 * TICK);
    assert.equal(n(), k + 1, 'the Default attack right after the skill');
    assert.equal(swingsOf(h, u)[k][7], stay & 2 ? undefined : 1, `stay ${stay}: the Default attack's first swing`);
    done(h);
  }
  // the data (buff templates switch_mode / switch_mode_restart_fsm, ToggleSkill `_restartFSM`): 斯卡蒂 S2 and 送葬人 S2 go on
  // without a restart, 银灰 S2 is a toggle that restarts nothing, 蕾缪安 S2 restarts both ways
  const chess = readJson('data/chess.json');
  for (const [id, i, want] of [['chess_char_3_05_a', 1, 3], ['chess_char_2_01_a', 1, 3], ['chess_char_4_22_a', 1, 3], ['chess_char_6_01_a', 1, undefined]]) {
    const a = chess[id].attackAnim;
    assert.ok(a.skills[i], `${id} has a record for skill ${i + 1}`);
    assert.equal(a.skills[i].stay, want, `${id} S${i + 1} (tools/local-extract/char_modes.py skill_no_restarts)`);
  }
});

// The cause this guards: a kit's second shot scheduled on its own outlives the attack it belongs to. One ability coroutine
// casts every spell of an attack (`_triggerDelta`), so whatever ends the cast takes the rest (`CleanupForNextCast`).
test('laterSpell: the later spell of an attack goes out unless its cast was cut — a stun over before it, 缴械, the skill of its mode ending (docs/rules/sim.md 「일반 공격 타이밍」 「모드가 바뀌면」)', () => {
  const cases = {
    plain: [() => {}, 1],
    stun: [(h, u) => h.b.applyStatus(u, 'stun', { duration: TICK }), 0],
    disarm: [(h, u) => h.b.applyStatus(u, 'disarm', { duration: 2 * TICK }), 0],
    skillEnd: [(h, u) => u.skill.end('test'), 0],
  };
  for (const [name, [cut, want]] of Object.entries(cases)) {
    const { h, u } = modeField();
    h.step();
    assert.ok(u.skill.activate('manual', { free: true }));
    h.runUntil(() => strikes(h, u).length > 0, 2);
    let n = 0;
    laterSpell(h.b, u, 0.2, () => { n++; });
    cut(h, u);
    h.run(0.3);
    assert.ok(!u.s.flags.stun && !u.s.flags.disarm, `${name}: over by then`);
    assert.equal(n, want, name);
    done(h);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// a mode's separate `_combat` ability, a mode switched to on the way (docs/rules/sim.md 「일반 공격 타이밍」)

/** An operator with both abilities: Attack clip 1 s / strike 0.4, Combat clip 1 s / strike 0.2, interval 2 s. */
function bothField({ swingSub = false } = {}) {
  const combat = { clip: 'Combat', dur: 1, hit: 0.2, max: 1 };
  const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: BAT }, skill: { duration: 30 }, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
    attackAnim: { base: { clip: 'Attack', dur: 1, hit: HIT, max: 1, combat },
      skills: swingSub ? [null, { clip: 'Skill_1', dur: 1, hit: HIT, max: 1, det: 1, sub: { clip: 'Sub', dur: 0.5, hit: 0.1, max: 1 } }] : [] } };
  const h = makeBattle({
    defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0 }) } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, 5] }],
    content: 'generic', kits: { t_op: () => ({ skill: { kind: 'duration', duration: 30, trigger: 'NEVER' } }) },
    autoFinish: false, timeLimit: 60, hooks: ['attack'], captureNoisy: true,
  });
  return { h, u: h.unit('t_op') };
}
const blockIt = (h, u) => { h.step(); const e = h.b.enemies[0]; u.blocking.push(e); e.blockedBy = u; return e; };

test('a separate combat ability: a block cuts the running attack, and its own cooldown and clip take over', () => {
  const { h, u } = bothField();
  h.run(0.2);
  assert.ok(u.swing, 'an attack mid wind-up');
  assert.equal(strikes(h, u).length, 0);
  const cd = u.atkCd;
  assert.ok(cd > 1.5, 'its cooldown is running');
  blockIt(h, u);
  const t0 = h.b.time;
  h.step();
  assert.ok(u.atkCombat, 'in the combat state');
  h.run(0.2 + 2 * TICK);
  assert.equal(strikes(h, u).length, 1, 'the wind-up cut, the combat swing ready at once');
  near(strikes(h, u)[0], t0 + 0.2, 'at the combat clip\'s frame', 2);
  assert.ok(u.atkCd > 1.5 && u.atkCdAlt < cd, 'each ability on its own cooldown, both running');
  done(h);
});

test('a separate combat ability: the unblocked attack waits out its own cooldown, not the combat one\'s', () => {
  const { h, u } = bothField();
  h.run(0.5);
  assert.equal(strikes(h, u).length, 1, 'the attack struck');
  const e = blockIt(h, u);
  h.run(0.3);
  assert.equal(strikes(h, u).length, 2, 'the combat swing');
  const altLeft = u.atkCdAlt;
  // the block ends during the combat swing's recovery: it plays out first (`CombatState.OnTick`)
  u.blocking.length = 0; e.blockedBy = null;
  h.step();
  assert.ok(u.atkCombat, 'still its cast');
  h.runUntil(() => !u.atkCombat, 2);
  assert.ok(u.atkCd > 0 && u.atkCd < altLeft, 'the attack\'s own cooldown has kept running');
  done(h);
});

// docs/rules/sim.md 「일반 공격 타이밍」 「첫 공격 begin」: `CombatState.OnEnter` casts a first attack only when the combat
// ability is ready as the unit enters the state; the ATTACK state's entry always does
const SEC = 'docs/rules/sim.md 「첫 공격 begin」 (CombatState.OnEnter isReady)';
const swingsOf = (h, u) => h.eventsOf('swing').filter((e) => e[1] === u.id);

test('a combat state entered with the combat ability ready opens on a first attack; entered on its cooldown, it does not', () => {
  const { h, u } = bothField();
  h.run(0.5);   // the attack swing from the first tick struck (its cooldown runs to ~2 s)
  const e = blockIt(h, u);
  h.runUntil(() => swingsOf(h, u).length === 2, 1);
  let sw = swingsOf(h, u).at(-1);
  assert.equal(sw[6], 1, `a combat swing: ${JSON.stringify(sw)}`);
  assert.equal(sw[7], 2, `the combat ability ready at the entry: a first attack — ${SEC}: ${JSON.stringify(sw)}`);
  // the block ends; the combat swing plays out, the unit attacks again in its ATTACK state (a new spell: first)
  h.run(HIT);
  u.blocking.length = 0; e.blockedBy = null;
  h.runUntil(() => swingsOf(h, u).length === 3, 3);
  sw = swingsOf(h, u).at(-1);
  assert.equal(sw[6] ?? 0, 0, `an attack swing: ${JSON.stringify(sw)}`);
  assert.equal(sw[7], 2, `the attack state's entry: a first attack: ${JSON.stringify(sw)}`);
  // blocked again while the combat cooldown (from ~0.53 s) still runs: the combat swing that follows is no first attack
  h.step();
  assert.ok(u.atkCombat === false && u.atkCdAlt > 0, 'the combat cooldown is running');
  u.blocking.push(e); e.blockedBy = u;
  h.runUntil(() => swingsOf(h, u).length === 4, 2);
  sw = swingsOf(h, u).at(-1);
  assert.equal(sw[6], 1, `a combat swing: ${JSON.stringify(sw)}`);
  assert.equal(sw[7], undefined, `entered on the combat cooldown: no first attack — ${SEC}: ${JSON.stringify(sw)}`);
  done(h);
});

test('a unit without a combat ability attacks a newly blocked enemy in its ATTACK state: no new first attack', () => {
  const { h, u } = field({ begin: 0.2 });
  h.run(0.5);
  assert.equal(swingsOf(h, u)[0][7], 1, 'the first swing opens on its begin');
  const e = h.b.enemies[0];
  u.blocking.push(e); e.blockedBy = u;
  h.runUntil(() => swingsOf(h, u).length === 2, 3);
  const sw = swingsOf(h, u)[1];
  assert.equal(sw[6], 1, `the blocked target (the renderer's combat clip): ${JSON.stringify(sw)}`);
  assert.equal(sw[7], undefined, `no COMBAT state without \`hasCombat\`, so no begin — ${SEC}: ${JSON.stringify(sw)}`);
  done(h);
});

test('a mode the running skill switches to on the way (atkSub): its attack is ready at once, on its own clip; the old swing cut by `det`', () => {
  const { h, u } = bothField({ swingSub: true });
  h.run(1.2);
  assert.ok(u.skill.activate('manual', { free: true }));
  h.run(0.2);
  assert.ok(u.swing, 'a skill-mode swing');
  const n = strikes(h, u).length, t0 = h.b.time;
  u.atkSub = true;
  h.run(0.1 + 2 * TICK);
  assert.equal(strikes(h, u).length, n + 1, 'the sub mode strikes on its own frame, the old wind-up cut');
  near(strikes(h, u).at(-1), t0 + 0.1, 'its frame', 2);
  done(h);
});

test('a skill without a mode of its own starting during a swing leaves it its targets (`AbilityStandard.DoCastOnTargets`)', () => {
  const op = { ...chessRec({ id: 't_op', stats: { atk: 100, bat: BAT }, skill: { duration: 30 }, rangeGrid: [[0, 0], [0, 1], [0, 2]] }),
    attackAnim: { base: { clip: 'Attack', dur: 1, hit: HIT, max: 1 }, skills: [] } };
  const h = makeBattle({
    defs: { chess: { t_op: op }, enemies: { e: enemyRec({ key: 'e', hp: 1e9, speed: 0 }) } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, 5] }, { key: 'e', pos: [10, 6] }],
    content: 'generic', kits: { t_op: () => ({ skill: { kind: 'duration', duration: 30, trigger: 'NEVER', attack: { maxTargets: 2 } } }) },
    autoFinish: false, timeLimit: 60, hooks: ['attack'], captureNoisy: true,
  });
  const u = h.unit('t_op');
  h.run(1.2);
  h.runUntil(() => u.swing, 2);
  const swing = u.swing;
  assert.equal(swing?.targets.length, 1, 'one target at the swing start');
  assert.ok(u.skill.activate('manual', { free: true }));
  h.run(HIT + TICK);
  assert.ok(u.swing !== swing, 'the swing struck');
  const c = h.hooksOf('attack').filter((x) => x.attacker === u).at(-1);
  assert.equal(c.targets.length, 1, 'the skill\'s second target joins from its next swing');
  assert.equal(c.isSkill, true, 'the strike is the skill\'s all the same');
  done(h);
});

test('a kit\'s attack whose ability turns the unit elsewhere says so before its \'atk\' (Battle.forceAttack `face`)', () => {
  const { h, u } = field();
  h.step();
  const evs = [];
  const ev = h.b._ev.bind(h.b);
  h.b._ev = (e) => { if ((e[0] === 'face' || e[0] === 'atk') && e[1] === u.id) evs.push(e); ev(e); };
  h.b.forceAttack(u, null, { face: 'D' });
  assert.deepEqual(evs.map((e) => e[0]), ['face', 'atk']);
  assert.equal(evs[0][2], 'D');
  evs.length = 0;
  h.b.forceAttack(u, null, { face: null });
  assert.deepEqual(evs.map((e) => e[0]), ['face', 'atk'], 'null: nowhere — the view keeps its facing');
  evs.length = 0;
  h.b.forceAttack(u, null);
  assert.deepEqual(evs.map((e) => e[0]), ['atk'], 'left out: the view turns it at the strike');
});

test('an enemy with both abilities: its attack is not cut by a block; afterwards the combat ability, on its own cooldown', () => {
  const rec = enemyRec({ key: 'e', hp: 1e9, atk: 100, speed: 0, range: 3, bat: 2 });
  rec.attackAnim = { clip: 'Attack', dur: 1, hit: HIT, max: 1, combat: { clip: 'Combat', dur: 1, hit: 0.2, max: 1 } };
  rec.applyWay = 'RANGED';
  const h = makeBattle({
    defs: { chess: { t_op: chessRec({ id: 't_op', stats: { atk: 0, maxHp: 1e9, def: 1e6 }, skill: null }) }, enemies: { e: rec } },
    units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'e', pos: [10, 6] }],
    content: 'none', autoFinish: false, timeLimit: 60,
  });
  const u = h.unit('t_op');
  const swings = [];
  const ev = h.b._ev.bind(h.b);
  h.step();
  const e = h.b.enemies[0];
  h.b._ev = (x) => { if (x[0] === 'swing' && x[1] === e.id) swings.push(x[2]); ev(x); };
  h.run(0.2);
  assert.ok(e.swing, 'an attack mid wind-up');
  e.blockedBy = u; u.blocking.push(e);
  h.step();
  assert.ok(e.swing, 'the block does not cut it');
  assert.equal(e.atkCombat, false, 'its cast plays out first');
  h.runUntil(() => e.atkCombat, 2);
  assert.ok(e.atkCombat, 'then the combat ability');
  h.runUntil(() => swings.length > 0, 1);
  assert.ok(Math.abs(swings[0] - 0.2) < 1e-6, `on its own clip: ${swings[0]}`);
  done(h);
});

test('the attack trigger searches every 3 ticks (ai.js attackSearch; docs/rules/sim.md 「일반 공격 타이밍」 대상 찾기 주기): an idle unit starts on the first search after its target came, up to 2 ticks late; an attack that cooled down searches at once', () => {
  const late = [];
  for (let wait = 6; wait < 9; wait++) {
    const { h, u } = field({ enemies: 0 });
    h.step(wait);
    assert.ok(!u.swing, 'nobody to attack');
    h.spawn('e', { pos: [10, 5] });
    let n = 0;
    while (!u.swing && n < 10) { h.step(); n++; }
    late.push(n);
    // no more delay from then on: strikes one interval apart
    h.run(BAT * 3 + 1);
    const at = strikes(h, u);
    assert.ok(at.length >= 3, 'she goes on attacking');
    for (let i = 1; i < at.length; i++) near(at[i] - at[i - 1], BAT, 'the interval', 0);
    done(h);
  }
  assert.deepEqual([...late].sort(), [1, 2, 3], `ticks to the swing after the spawn: ${late}`);
  // an enemy's attack trigger too: an unblocked shooter with an operator come into its reach
  const starts = [];
  for (let wait = 6; wait < 9; wait++) {
    const h = makeBattle({
      defs: { chess: { t_op: chessRec({ id: 't_op', stats: { atk: 0, maxHp: 1e6, blockCnt: 0 }, skill: null }) }, enemies: { r: enemyRec({ key: 'r', hp: 1e9, speed: 0, atk: 10, range: 2 }) } },
      units: [{ chessId: 't_op', row: 10, col: 4 }], enemies: [{ key: 'r', pos: [10, 9] }], content: 'none', autoFinish: false, timeLimit: 60,
    });
    h.step(wait);
    const e = h.enemies()[0];
    assert.ok(!(e.atkCd > 0), 'nobody in its reach');
    e.x = 5; h.b._indexEnemy(e);
    let n = 0;
    while (!(e.atkCd > 0) && n < 10) { h.step(); n++; }
    starts.push(n);
    done(h);
  }
  assert.deepEqual([...starts].sort(), [1, 2, 3], `ticks to the enemy's attack: ${starts}`);
});
