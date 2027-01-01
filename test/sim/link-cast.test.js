// A cast that waits for its projectiles (server/sim/linkcast.js, docs/rules/sim.md 「투사체를 기다리는 시전」): 崖心 S2, 歌蕾蒂娅 S1 / S2
// and 乌尔比安 S1, and the closing FinalAttack of 歌蕾蒂娅 S3, hold until their harpoons / anchors are gone, then for the end clip; a cut cast stops them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, enemyRec } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';

const RULE = 'docs/rules/sim.md 「투사체를 기다리는 시전」';
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 3 * TICK, `${msg}: ${a} ≈ ${b} (${RULE})`);

/** One operator with skill `index` charged and the enemies `at` ([row, col]). */
function field(chessId, index, at, { mass = 1 } = {}) {
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 400, hooks: ['damaged', 'statusApplied', 'attack'], captureNoisy: true,
    defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e7, speed: 0, mass }) } },
    units: [{ chessId, row: 10, col: 4, carryState: { sp: 999 }, skillIndex: index }],
    enemies: at.map((pos) => ({ key: 'e', pos })),
  });
  const stuns = (e) => h.hooksOf('statusApplied').filter((c) => c.status === 'stun' && c.target === e).length;
  return { h, u: h.unit(chessId), stuns };
}

/** Runs to the cast's start and to the step its projectiles are gone in: the two times. */
function follow(h, u) {
  assert.ok(h.runUntil(() => u.linkCast, 8), `the cast waits for its projectiles (${RULE})`);
  const from = h.battle.time;
  assert.ok(h.runUntil(() => u.linkCast.shots.length > 0, 3), 'it fires');
  assert.ok(h.runUntil(() => !u.linkCast, 5), 'and lets go');
  return { from, gone: h.battle.time };
}

test('崖心 S2 stays in the Skill state until the last harpoon lets go, then for her end clip', () => {
  const { h, u } = field('chess_char_2_03_a', 1, [[10, 7], [10, 6]]);
  const { from, gone } = follow(h, u);
  near(gone - from, u.skill.castTiming().strike + 0.3 + 1, 'the begin clip to its OnAttack, the flight, a pull of 1 s');
  near(u.skillStateUntil - gone, u.skill.cast.link.end, 'the end clip');
  assert.ok(u.skill.nextCastAt >= u.skillStateUntil - 1e-9 && Number.isFinite(u.skill.nextCastAt));
  const offs = h.eventsOf('skill').filter((e) => e[1] === u.id && e[2] === 0);
  assert.equal(offs.length, 1, 'the view turns the skill off, which plays the end clip, once: as they are gone');
  // what the view ends the cast's effects by (docs/rules/fx.md 「스킬 시전 이펙트의 시작과 끝」)
  assert.equal(h.eventsOf('skill').find((e) => e[1] === u.id && e[2] === 1)[4][2], 1, 'the cast lasts until its projectiles are gone');
  near(offs[0][4], u.skill.cast.link.end, 'the seconds it has left');
});

test('崖心 S2 cut by a stun: the harpoon stops where it is and stuns its enemy (`_extraBuffsInTheEnd`), and the cast is over', () => {
  for (const flying of [true, false]) {
    const { h, u, stuns } = field('chess_char_2_03_a', 1, [[10, 7]]);
    assert.ok(h.runUntil(() => u.linkCast?.shots.length === (flying ? 1 : 2), 8));
    const e = h.enemies()[0];
    if (!flying) h.run(0.2);
    assert.equal(stuns(e), 0);
    h.battle.applyStatus(u, 'stun', { duration: 1 });
    h.run(2 * TICK);
    assert.equal(stuns(e), 1, flying ? 'in flight' : 'while it pulls');
    assert.equal(u.linkCast, null);
    if (flying) assert.equal(h.hooksOf('damaged').filter((c) => c.source === u && c.target === e).length, 0, 'the stopped harpoon deals nothing');
    assert.ok(!e.pulled?.list.length, 'nothing pulls it on (it slides out its speed)');
  }
});

test('a silence stops the harpoon too, but the cast ends with its end clip', () => {
  const { h, u } = field('chess_char_2_03_a', 1, [[10, 7]]);
  assert.ok(h.runUntil(() => u.linkCast?.shots.length === 2, 8));
  h.battle.addBuff(u, { key: 'test:silence', duration: 5, flags: { silence: true } });
  h.run(3 * TICK);
  assert.equal(u.linkCast, null);
  near(u.skillStateUntil - h.battle.time, u.skill.cast.link.end, 'the end clip');
});

test('her fall stops the harpoon, and the enemy it was at is stunned', () => {
  const { h, u, stuns } = field('chess_char_2_03_a', 1, [[10, 7]]);
  assert.ok(h.runUntil(() => u.linkCast?.shots.length === 1, 8));
  h.battle.kill(u, null);
  h.run(2 * TICK);
  assert.equal(stuns(h.enemies()[0]), 1);
});

test('乌尔比安 S1: the anchor holds him for its flight and its pull, then the end clip', () => {
  // (an enemy in his attack range for the automatic cast, the farther one for the anchor)
  const { h, u } = field('chess_char_5_05_a', 0, [[10, 5], [10, 7]], { mass: 3 });   // (3: 中力 moves it a little, for half of the 1.3 s)
  const { from, gone } = follow(h, u);
  near(gone - from, u.skill.castTiming().strike + 0.25 + 0.65, 'the flight and the pull');
  near(u.skillStateUntil - gone, u.skill.cast.link.end, 'the end clip');
});

test('乌尔比安 S1: the anchor of an enemy that falls stays 1.3 s more while another it caught lives; with none left it is gone', () => {
  // `when`: the anchor's hit fells it, or it falls on the pull
  for (const when of ['hit', 'pull']) for (const other of [true, false]) {
    const { h, u } = field('chess_char_5_05_a', 0, [[10, 5], [10, 7], ...(other ? [[10, 7.2]] : [])]);
    assert.ok(h.runUntil(() => u.linkCast?.shots.length > 0, 8));
    const target = h.enemies()[1], cast = u.linkCast;
    if (when === 'hit') target.hp = 1;
    assert.ok(h.runUntil(() => (when === 'hit' ? !target.alive : target.pulled?.list.length), 2));
    if (when === 'pull') { h.run(0.2); assert.ok(target.pulled?.list.length); h.battle.kill(target, u); }
    const t0 = h.battle.time;
    assert.ok(h.runUntil(() => u.linkCast !== cast, 4));
    near(h.battle.time - t0, other ? 1.3 + 2 * TICK : 0, `${when}, ${other ? 'another lives' : 'none left'}`);
  }
});

test('歌蕾蒂娅 S1 and S2: the next attack waits for the harpoon of the last', () => {
  for (const index of [0, 1]) {
    const { h, u } = field('chess_char_4_12_a', index, [[10, 6]]);
    const { from, gone } = follow(h, u);
    assert.ok(gone - from > 1.2, `S${index + 1}: its harpoon pulls for 1 s`);
    assert.ok(u.castLeft > 0.5 && u.castLeft <= 1 + 1e-9, `S${index + 1}: the end clip, 1 s at most (${u.castLeft})`);
    const n = h.hooksOf('attack').length;
    h.run(u.castLeft - 2 * TICK);
    assert.equal(h.hooksOf('attack').length, n, `S${index + 1}`);
    assert.ok(h.runUntil(() => h.hooksOf('attack').length > n, 4), `S${index + 1}: attacks on`);
  }
});

test('歌蕾蒂娅 S1 and S2 on the real match path: as the harpoon of an attack is gone the view hears it — \'endScale\' with the end clip\'s scale and the time left', async () => {
  const { makeMatch, give, clearPieces, specOf } = await import('../match/harness.js');
  const { createBattleFromSpec } = await import('../../server/sim/spec.js');
  for (const index of [0, 1]) {
    const seats = [{ seat: 0, playerId: 'p_0', name: 'P0', isBot: false, connected: true }];
    const h = makeMatch({ mode: 'solo', difficulty: 'NORMAL', seats, seed: 11 }).start();
    h.toPrep(1);
    h.setStage('act2autochess_m04');
    const m = h.m, ps = h.ps('p_0');
    clearPieces(ps);
    const p = give(m, ps, 'chess_char_4_12_a', 'hand');
    assert.ok(m.handle('p_0', { t: 'g.move', uid: p.uid, to: { area: 'board', row: 9, col: 4 }, dir: 'RIGHT' }).ok);
    const spec = JSON.parse(JSON.stringify(specOf(m, ps)));
    spec.players[0].units[0].skillIndex = index;
    const b = createBattleFromSpec(spec, m.ds);
    /** @type {[number, unknown[]][]} */
    const evs = [];
    const ev = b._ev.bind(b);
    b._ev = (e) => { evs.push([b.time, e]); return ev(e); };
    b.start();
    const u = b.allyUnits.find((x) => x.kind === 'op' && x.def.charId === 'char_474_glady');
    assert.ok(u, '歌蕾蒂娅 on the field');
    let gone = null;
    for (let i = 0; i < Math.round(20 / b.dt) && gone == null; i++) {
      if (!u.skill.active && b.enemiesInKeys(u.rangeKeys, u, u.profile).length) u.skill.activate('test', { free: true });
      const had = !!u.linkCast;
      b.step();
      if (had && !u.linkCast) gone = b.time;
    }
    assert.ok(gone != null, `S${index + 1}: an attack waited for its harpoon (${RULE})`);
    const mine = evs.filter(([, e]) => e[1] === u.id && e[0] === 'endScale');
    assert.equal(mine.length, 1, `S${index + 1}: one 'endScale' event (${RULE})`);
    const [, e] = mine[0];
    assert.equal(e[2], 1, `S${index + 1}: the end clip at 1 (her attack time is longer than the begin and end clips)`);
    near(/** @type {number} */ (e[3]), u.castLeft + b.dt, `S${index + 1}: the time left of the cast`);
  }
});

/** 歌蕾蒂娅's S3 run to its end, in its closing FinalAttack; `far`: the enemy has left the 捕网's place. Records the cast's times from there. */
function closing({ mass = 1, far = false } = {}) {
  const { h, u } = field('chess_char_4_12_a', 2, [[10, 6]], { mass });
  assert.ok(h.runUntil(() => u.mem.tornado, 9), 'her S3 runs');
  if (far) u.mem.tornado.net = { x: 1, y: 1 };
  assert.ok(h.runUntil(() => !u.skill.active, 20), 'and ends');
  const t0 = h.battle.time, e = h.enemies()[0];
  assert.equal(u.skillStateUntil, Infinity, `the Skill state waits for the 捕网 (${RULE})`);
  h.events.splice(0);
  return { h, u, e, t0, at: () => h.battle.time - t0, ends: () => h.eventsOf('endScale').map((x) => x[2]) };
}
/** The 捕网 pulls its enemy (a last pull of her whirlpool may still run as the cast starts). */
const caught = (u) => (u.linkCast?.shots ?? []).some((s) => !s.done && !('isProjectile' in s));

test('歌蕾蒂娅 S3: the closing FinalAttack lasts until the 捕网 lets go, then for its end clip, 1 s at most', () => {
  const { h, u, at, ends } = closing();
  assert.ok(h.runUntil(() => caught(u), 2));
  near(at(), 0.367 + TICK, 'the 捕网 on the begin clip\'s OnAttack');
  assert.ok(h.runUntil(() => !u.linkCast, 4));
  near(at(), 0.367 + 2 * TICK + 1.3, 'its two pulls');
  near(u.skillStateUntil - h.battle.time, 1, 'the end clip (1.167 s) is cut at 1 s');
  assert.deepEqual(ends(), [1]);
});

test('歌蕾蒂娅 S3: a 捕网 that cannot move what it caught is gone at once, and the end clip follows the begin clip; one that caught nothing lives its 1.3 s', () => {
  for (const heavy of [true, false]) {
    const { h, u, t0, ends } = closing(heavy ? { mass: 9 } : { far: true });
    assert.ok(h.runUntil(() => !u.linkCast, 4));
    const gone = h.battle.time - t0;
    near(gone, 0.367 + TICK + (heavy ? 0 : 1.3 + TICK), heavy ? 'gone as it was thrown' : 'its life');
    near(u.skillStateUntil - t0, heavy ? 0.633 + 1.167 : gone + 1, 'the end clip');
    assert.deepEqual(ends(), [1]);
  }
});

test('歌蕾蒂娅 S3: an enemy fallen on the 捕网 keeps its net for 1 s more while another it caught lives', () => {
  const { h, u } = field('chess_char_4_12_a', 2, [[10, 6], [10, 6.2]]);
  assert.ok(h.runUntil(() => u.mem.tornado, 9));
  assert.ok(h.runUntil(() => !u.skill.active, 20));
  assert.ok(h.runUntil(() => caught(u), 2));
  h.run(1.1);
  assert.ok(caught(u), 'the second pull');
  h.battle.kill(h.enemies()[0], u);
  const t0 = h.battle.time;
  assert.ok(h.runUntil(() => !u.linkCast, 4));
  near(h.battle.time - t0, 1, `_secondPartTime again (${RULE})`);
});

test('歌蕾蒂娅 S3: a stun stops the 捕网, a freeze does not; either ends the Skill state, and its sequence group lets the cast run on', () => {
  for (const status of ['stun', 'freeze']) {
    const { h, u, ends } = closing();
    assert.ok(h.runUntil(() => caught(u), 2));
    h.run(0.3);
    h.battle.applyStatus(u, status, { duration: 0.5 });
    h.run(3 * TICK);
    assert.equal(u.skillStateUntil, 0, 'the Skill state is over');
    assert.equal(caught(u), status === 'freeze', status);
    assert.deepEqual(ends(), [0], 'the view leaves the row');
    assert.ok(h.runUntil(() => !u.linkCast, 3));
    assert.equal(u.skillStateUntil, 0);
  }
});

test('歌蕾蒂娅 S3: cut before the throw, the 捕网 goes with her next attack\'s OnAttack, or once her attack time is over', () => {
  const { h, u, at } = closing();
  h.battle.applyStatus(u, 'freeze', { duration: 4 });
  h.run(1);
  assert.equal(caught(u), false);
  assert.ok(h.runUntil(() => caught(u), 2));
  near(at(), 1.8 + TICK, 'no OnAttack comes');
  const f = closing();
  f.h.battle.applyStatus(f.u, 'stun', { duration: 0.5 });
  const n = f.h.hooksOf('attack').length;
  assert.ok(f.h.runUntil(() => f.h.hooksOf('attack').length > n, 3));
  f.h.run(2 * TICK);
  assert.ok(f.at() < 1.6 && caught(f.u), `with her attack: ${f.at()}`);
});

test('歌蕾蒂娅 S3: a silence stops the 捕网, and the cast ends with its end clip; her fall stops it too', () => {
  const { h, u, ends } = closing();
  assert.ok(h.runUntil(() => caught(u), 2));
  h.run(0.8);
  h.battle.addBuff(u, { key: 'test:silence', duration: 5, flags: { silence: true } });
  h.run(3 * TICK);
  assert.equal(caught(u), false);
  assert.deepEqual(ends(), [1]);
  near(u.skillStateUntil - h.battle.time, 1, 'the end clip, cut at what is left of her attack time or 1 s');
  const f = closing();
  assert.ok(f.h.runUntil(() => caught(f.u), 2));
  f.h.battle.kill(f.u, null);
  f.h.run(2 * TICK);
  assert.ok(!f.e.pulled?.list.length);
});

test('仇白 S2 cut before its strike (its group lets the clip\'s ability run on): the strike comes with her next attack\'s OnAttack, or at the clip\'s end', () => {
  for (const [stun, at] of [[0.1, 0.8], [3, 1.167]]) {
    const { h, u } = field('chess_char_6_15_a', 1, [[10, 5]]);
    assert.ok(h.runUntil(() => u.skill._castStage, 9), 'her S2 is cast');
    const t0 = h.battle.time, n = h.hooksOf('attack').length;
    h.run(0.2);
    h.battle.applyStatus(u, 'stun', { duration: stun });
    assert.ok(h.runUntil(() => u.skill._castStage?.strikeAt == null, 3));
    assert.ok(Math.abs(h.battle.time - t0 - at) < 0.12, `stunned ${stun} s: ${h.battle.time - t0}`);
    assert.equal(h.hooksOf('attack').length > n, stun < 1, 'with the attack');
  }
});

// ---- a `bare` link: no channel, the action and the flight, whichever ends later (W S1, 灵知 S1, the 链术师's bolts …)

/** The units of a field with W (规程 4_17) S1 ready, her cast under way with the grenade in the air. */
function grenade(dist = 4) {
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 400, hooks: ['damaged', 'statusApplied', 'attack'], captureNoisy: true, season: 'act3autochess',
    defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e7, speed: 0 }) } },
    units: [{ chessId: 'chess_char_4_17_a', row: 10, col: 4, carryState: { sp: 999 }, skillIndex: 0 }],
    enemies: [[10, 4 + dist], [10, 4 + dist]].map((pos) => ({ key: 'e', pos })),
  });
  const u = h.unit('chess_char_4_17_a');
  assert.ok(h.runUntil(() => u.linkCast?.shots.length, 8), `W S1 waits for her grenade (${RULE})`);
  return { h, u };
}

test('W S1: the Skill state lasts until the grenade lands, past its action', () => {
  const { h, u } = grenade();
  const c = u.linkCast, [shot] = c.shots;
  shot.moveScale = 0.1;   // (a flight longer than her action)
  assert.ok(h.runUntil(() => h.battle.time > c.at + c.dur + 0.2, 4));
  assert.ok(!shot.done && u.linkCast === c && u.skillStateUntil === Infinity, `she holds while it flies (${RULE})`);
  shot.moveScale = 1;
  assert.ok(h.runUntil(() => shot.done, 4));
  h.run(2 * TICK);
  assert.ok(!u.linkCast && u.skillStateUntil <= h.battle.time + 1e-9, 'and lets go as it lands');
});

test('W S1: a stun in its flight cuts the cast, and the grenade hits its target alone at once', () => {
  const { h, u } = grenade();
  const [shot] = u.linkCast.shots;
  assert.ok(!shot.done);
  const hits = () => h.hooksOf('damaged').filter((c) => c.source === u && c.dmg.tags?.includes('cqbw:grenade')).length;
  h.battle.applyStatus(u, 'stun', { duration: 1 });
  h.run(2 * TICK);
  assert.ok(shot.done && !u.linkCast, `cut (${RULE})`);
  assert.equal(hits(), 1, 'the target, not the one beside it (Projectile._DealHitTraceTarget)');
});

test("异客: a bolt whose cast a stun cuts is gone (no `_alwaysHitTraceTargetInTheEnd`); 链术师 swings wait for theirs", () => {
  const h = makeBattle({
    seed: 7, autoFinish: false, timeLimit: 400, hooks: ['damaged'], captureNoisy: true,
    defs: { enemies: { e: enemyRec({ key: 'e', hp: 1e7, speed: 0 }) } },
    units: [{ chessId: 'chess_char_6_05_a', row: 10, col: 4, skillIndex: 0 }], enemies: [{ key: 'e', pos: [10, 6] }],
  });
  const u = h.unit('chess_char_6_05_a');
  assert.ok(h.runUntil(() => u.linkCast?.shots.length, 8), 'the swing waits for its bolt');
  const [shot] = u.linkCast.shots, n = h.hooksOf('damaged').length;
  assert.ok(!shot.done);
  h.battle.applyStatus(u, 'stun', { duration: 0.5 });
  h.run(10 * TICK);
  assert.ok(shot.done);
  assert.equal(h.hooksOf('damaged').length, n, `nothing lands (${RULE})`);
  assert.ok(h.runUntil(() => h.hooksOf('damaged').length > n, 8), 'and it attacks again');
});

test('灵知 S1: a second shot 0.2 s after the first at the same enemy, the cast waits for both, and a stun between them loses it', () => {
  const start = () => {
    const f = field('chess_char_4_13_a', 0, [[10, 6], [10, 5]]);
    const seen = [];
    const hits = () => f.h.hooksOf('damaged').filter((c) => c.source === f.u && c.dmg.isSkill);
    assert.ok(f.h.runUntil(() => f.h.hooksOf('attack').some((c) => c.attacker === f.u && c.isSkill), 8), 'her S1 strikes');
    seen.push(f.h.battle.time);
    return { ...f, seen, hits, spells: () => f.h.hooksOf('attack').filter((c) => c.attacker === f.u && c.isSkill).map((c) => c.spell) };
  };
  const { h, u, seen, hits, spells } = start();
  const cast = u.linkCast;
  assert.deepEqual(spells(), [0]);
  assert.ok(h.runUntil(() => spells().length === 2, 2), `the second shot (${RULE})`);
  near(h.battle.time - seen[0], 0.2, '`_triggerDelta`');
  assert.deepEqual(spells(), [0, 1]);
  assert.equal(u.linkCast, cast, 'the same cast, still waiting');
  const last = cast.shots.at(-1);
  assert.ok(h.runUntil(() => last.done, 2));
  assert.equal(hits().length, 2);
  assert.equal(hits()[0].target, hits()[1].target, 'at the same enemy');
  const f = start();
  f.h.run(2 * TICK);
  f.h.battle.applyStatus(f.u, 'stun', { duration: 1 });
  f.h.run(0.8);
  assert.deepEqual(f.spells(), [0], 'no second shot');
  assert.ok(!f.u.linkCast);
});
