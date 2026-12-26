// The client's coroutine turn (docs/rules/sim.md 「전투 코루틴 차례」): an ability's wait is over after every unit of its frame has
// ticked. Waits set in a unit's tick count that step's turn, waits set in the turn the next one's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBattle, chessRec, enemyRec } from '../helpers/battleHarness.js';
import { TICK } from '../../server/sim/constants.js';
import { eventSteps } from '../../server/sim/projectiles.js';

const DEFS = { dummy: { stats: { maxHp: 1e6, atk: 0, def: 0, res: 0, moveSpeed: 0, attackInterval: 1 } } };
const WHY = 'docs/rules/sim.md 「전투 코루틴 차례」';

/** A battle whose steps log each unit's tick, a strike's damage and the timers. */
function field() {
  const h = makeBattle({ timeLimit: 60, units: [{ chessId: 'chess_char_6_01_a', row: 10, col: 3 }], enemies: [], defs: DEFS });
  h.step();
  return h;
}

test('a timer set in a unit\'s tick runs before the units of its step, one set in the coroutine turn after them', () => {
  const h = field(), b = h.b, log = [];
  const line = b._tickUnits.bind(b);
  let set = true;
  b._tickUnits = (dt) => {
    line(dt);
    log.push(['units', b.tickCount]);
    if (!set) return;
    set = false;
    b.after(2 * TICK, () => log.push(['fromUnit', b.tickCount]));
    b.after(0, () => {
      log.push(['turn', b.tickCount]);
      b.after(2 * TICK, () => log.push(['fromTurn', b.tickCount]));
    }, { late: true });
  };
  const t = b.tickCount;
  h.step(5);
  const at = (k) => log.findIndex((x) => x[0] === k), units = (n) => log.findIndex((x) => x[0] === 'units' && x[1] === t + n);
  assert.deepEqual([log[at('turn')][1], log[at('fromUnit')][1], log[at('fromTurn')][1]], [t, t + 2, t + 2], WHY);
  assert.ok(at('turn') > units(0) && at('fromUnit') < units(2) && at('fromTurn') > units(2), `${JSON.stringify(log)} — ${WHY}`);
});

test('an attack strikes in the coroutine turn of its OnAttack frame: after the units, whatever its place in their line, also when a stun came after its unit\'s tick', () => {
  for (const stun of [false, true]) {
    const h = field(), b = h.b, u = h.unit('chess_char_6_01_a');
    h.spawn('dummy', { pos: [10, 5] });
    const line = b._tickUnits.bind(b);
    let ticked = -1, due = -1, struck = null;
    b._tickUnits = (dt) => {
      line(dt);
      ticked = b.tickCount;
      if (u.swing?.due && due < 0) { due = b.tickCount; if (stun) b.applyStatus(u, 'stun', { duration: 1, source: null }); }
    };
    b.on('attack', (c) => { if (c.attacker === u) struck ??= { step: b.tickCount, after: ticked === b.tickCount, turn: b._inTurn }; });
    h.runUntil(() => struck, 10);
    assert.ok(due >= 0 && struck, 'a swing and its strike');
    assert.deepEqual(struck, { step: due, after: true, turn: true }, `${stun ? 'stunned after its tick' : 'plain'} — ${WHY}`);
  }
});

test('a clip\'s event on frame k is seen in the k + 1-th late tick: the client\'s tick is a hair under 1/30 s', () => {
  // (SpineAnimator adds the FP tick, 143165440 / 2^32 s, as a float to the track\'s time; EventTimeline fires at time >= the event\'s)
  const dt = Math.fround(143165440 / 2 ** 32);
  assert.ok(dt < 1 / 30);
  let time = 0, ticks = 0;
  for (let k = 1; k <= 300; k++) {
    while (time < Math.fround(k / 30)) { time = Math.fround(time + dt); ticks++; }   // loop-cap: one tick a frame
    assert.equal(ticks, k + 1, `frame ${k}`);
    // the data keeps six decimals, rounded up or down (0.666667, 0.433333)
    for (const sec of [k / 30, Math.round(k / 30 * 1e6) / 1e6]) assert.equal(eventSteps(sec), k + 1, `frame ${k} as ${sec} s — ${WHY}`);
  }
  assert.deepEqual([eventSteps(10.5 / 30), eventSteps(0)], [11, 1], 'a scaled clip\'s event between two frames: the first tick past it');
});

test('an operator\'s attack strikes k + 1 steps after its swing starts, k the OnAttack frame of its clip, whichever way three decimals round it', () => {
  // 0.4 s, 0.466667 and 0.433333: 12, 14 and 13 frames, at the clip\'s own speed (`max` 1)
  for (const k of [12, 13, 14]) {
    const gun = { ...chessRec({ id: 'gun', stats: { atk: 100, bat: 1.3 }, skill: null }), attackAnim: { base: { clip: 'Attack', dur: 1, hit: Math.round(k / 30 * 1e6) / 1e6, max: 1 }, skills: [] } };
    const h = makeBattle({ content: 'none', timeLimit: 60, units: [{ chessId: 'gun', row: 10, col: 3 }], enemies: [], defs: { chess: { gun }, enemies: DEFS } });
    h.step();
    const b = h.b, u = h.unit('gun');
    h.spawn('dummy', { pos: [10, 4] });
    let from = -1, at = -1;
    const ev = b._ev.bind(b);
    b._ev = (e) => { if (e[0] === 'swing' && e[1] === u.id && from < 0) from = b.tickCount; return ev(e); };
    b.on('attack', (c) => { if (c.attacker === u && at < 0) at = b.tickCount; });
    assert.ok(h.runUntil(() => at >= 0, 10));
    assert.equal(at - from, k + 1, `frame ${k} — ${WHY}`);
  }
});

test('eventTurns: a clip that starts where a wait ends is one step sooner than the two add up to, unless the wait began in the turn', () => {
  const h = field(), b = h.b, got = [];
  const ask = (where) => got.push([where, b.eventTurns(10 / 30), b.eventTurns(10 / 30, 0.5)]);
  ask('unit');
  b.after(0, () => ask('turn'), { late: true });
  b.after(TICK, () => ask('front'), { coroutine: true, late: false });   // (before a step\'s units: the turn of the step before)
  h.step(3);
  assert.deepEqual(got, [['unit', 11, 25], ['turn', 11, 26], ['front', 10, 25]], WHY);
});

// ---- the attacks a kit counts itself -------------------------------------------------------------------------------------
// (their strikes used to come in the kit's own tick: a boss's in its tick hook, where a stun of the same step stopped them)

/** Runs `h` until `hit()` marks a strike; whether it came in the coroutine turn. `stunAt`: the step after whose units `e` is stunned. */
function strikeOf(h, e, arm, stunAt = -1) {
  const b = h.b, line = b._tickUnits.bind(b);
  let got = null;
  arm(() => { got ??= { step: b.tickCount, turn: b._inTurn || b._fromLine }; });
  b._tickUnits = (dt) => { line(dt); if (b.tickCount === stunAt) e.s.flags.stun = true; };
  h.runUntil(() => got, 20);
  return got;
}
const onCall = (b, name, is) => (mark) => { const f = b[name].bind(b); b[name] = (...a) => { if (is(...a)) mark(); return f(...a); }; };

for (const [name, key, arm] of [
  ['假想敌：管\'s shots', 'enemy_9021_acduml', (b, e) => onCall(b, 'addProjectile', (p) => p.source === e)],
  ['“萨米的意志”\'s 冰凌', 'enemy_9033_acdeer', (b) => onCall(b, 'fx', (k) => k === 'column')],
]) test(`${name}: the strike a boss kit times comes in the coroutine turn, also when a stun came after its tick in that step; one of the step before cuts it`, () => {
  const run = (stunAt) => {
    const h = makeBattle({ timeLimit: 120, autoFinish: false, seed: 3, units: [{ chessId: 'chess_char_6_01_a', row: 10, col: 4 }], enemies: [] });
    h.step();
    const e = h.spawn(key, { pos: [10, 8], tag: 'boss', mods: { speedMul: 0 } });
    assert.ok(e, key);
    return strikeOf(h, e, arm(h.b, e), stunAt);
  };
  const plain = run(-1);
  assert.ok(plain, 'a strike');
  assert.equal(plain.turn, true, WHY);
  assert.deepEqual(run(plain.step), plain, `the stun of its step — ${WHY}`);
  const cut = run(plain.step - 1);
  assert.ok(!cut || cut.step > plain.step, `the stun of the step before — ${WHY}`);
});

for (const [name, unit, own] of [
  ['호시구마 S3', { chessId: 'chess_char_4_17_a', skillIndex: 2 }, (c) => c.dmg.isAttack],
  ['모스티마 S2', { chessId: 'chess_char_4_02_a', skillIndex: 1 }, (c) => c.dmg.tags?.includes('timeLock')],
]) test(`${name} (ChannelingMeleeAttack): every hit of the channel comes in the coroutine turn, a second of whole frames apart`, () => {
  const h = makeBattle({ timeLimit: 120, autoFinish: false, units: [{ uid: 1, row: 10, col: 4, ...unit }], enemies: [], defs: { enemies: { e_still: enemyRec({ key: 'e_still', hp: 1e9, speed: 0, atk: 0 }) } } });
  h.step();
  h.spawn('e_still', { pos: [10, 5] });
  const b = h.b, u = h.unit(1), hits = [];
  b.on('damaged', (c) => { if (c.source === u && u.skill.active && own(c)) hits.push([b.tickCount, b._inTurn || b._fromLine]); });
  h.run(1.5);
  assert.ok(u.skill.activate('test', { free: true }));
  h.run(5);
  assert.ok(hits.length >= 4, `${hits.length} hits`);
  assert.ok(hits.every((x) => x[1]), `${JSON.stringify(hits)} — ${WHY}`);
  assert.deepEqual(hits.slice(1).map((x, i) => x[0] - hits[i][0]), hits.slice(1).map(() => 30));
});

test('澄闪 S3: the drones her modes\' attack releases go out in the coroutine turn her attack time ends in, their projectiles\' first turn two steps on', () => {
  const h = makeBattle({ timeLimit: 120, autoFinish: false, enemies: [], defs: { enemies: { e_still: enemyRec({ key: 'e_still', hp: 1e9, speed: 0, atk: 0 }) } },
    units: [{ uid: 1, diy: { slot: 'chess_char_6_diy1_a', charId: 'char_377_gdglow', skillIndex: 2, uniEquipId: null }, row: 10, col: 4 }] });
  h.step();
  h.spawn('e_still', { pos: [10, 6] });
  const b = h.b, u = h.unit(1), fx = b.fx.bind(b);
  let swing = null, out = null;
  b.fx = (k, p) => { if (k === 'droneLock') out ??= { step: b.bornStep(), line: b._fromLine }; return fx(k, p); };
  h.run(1.5);
  assert.ok(u.skill.activate('test', { free: true }));
  h.runUntil(() => { if (!swing && u.mem.gdCast?.swing) swing = { step: b.tickCount - 1, wait: Math.round(u.s.interval / TICK) }; return out; }, 8);
  assert.ok(swing && out, 'her cast and its release');
  assert.deepEqual(out, { step: swing.step + swing.wait - 1, line: true }, WHY);
  assert.equal(Math.round(u.mem.gdDrones[0].at / TICK), out.step + 2, 'first turn of the drone\'s projectile');
});
